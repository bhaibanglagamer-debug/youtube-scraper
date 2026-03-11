import { NextResponse } from 'next/server';
import dns from 'dns';
import { promisify } from 'util';
import emailValidator from 'email-validator';

const resolveMx = promisify(dns.resolveMx);

// Validates a single email address
async function verifyEmail(email: string) {
  const result = {
    email,
    isValidFormat: false,
    hasMxRecord: false,
    status: 'invalid', // default to invalid
  };

  try {
    // 1. Syntax Check
    if (!emailValidator.validate(email)) {
      result.status = 'invalid_format';
      return result;
    }
    result.isValidFormat = true;

    // 2. Domain MX Record Check
    const domain = email.split('@')[1];
    
    // Check local dev/test domains quickly
    if (domain === 'example.com' || domain === 'test.com') {
      result.hasMxRecord = false;
      result.status = 'no_mx_record';
      return result;
    }

    try {
      const mxRecords = await resolveMx(domain);
      if (mxRecords && mxRecords.length > 0) {
        result.hasMxRecord = true;
        result.status = 'valid';
      } else {
         result.status = 'no_mx_record';
      }
    } catch (dnsError) {
       result.status = 'dns_error';
    }

    return result;
  } catch (error) {
    result.status = 'verification_error';
    return result;
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { emails } = body;

    if (!emails || !Array.isArray(emails)) {
      return NextResponse.json(
        { error: 'Invalid payload. Expected an array of emails.' },
        { status: 400 }
      );
    }

    // Process the emails. 
    // The frontend will chunk them in batches of 50-100 so the Vercel/Next API route doesn't time out.
    const results = await Promise.all(
      emails.map((email: string) => verifyEmail(email))
    );

    return NextResponse.json({ results });
  } catch (error) {
    console.error('Error verifying emails:', error);
    return NextResponse.json(
      { error: 'Failed to verify emails.' },
      { status: 500 }
    );
  }
}
